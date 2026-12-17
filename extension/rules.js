// Pure decision logic: facts from Claude + your criteria (criteria.json) -> what to reply.
// Claude never writes reply text; everything sent comes from the templates here.
(function (root) {
  const DEFAULTS = {
    askTemplate: "{greeting}\n\n{thanks} Before we set up a call, could you please share {missing}?",
    chatTemplate: "{greeting}\n\n{thanks} This sounds interesting and I'd be happy to chat. When would suit you?",
    declineOfficeTemplate:
      "{greeting}\n\n{thanks} I'm not considering fully office-based roles at the moment, so this one isn't for me, but please keep me in mind for remote or hybrid roles.",
    declineSalaryTemplate:
      "{greeting}\n\n{thanks} Unfortunately the salary is below what I'm looking for, so this one isn't for me, but please keep me in mind for future roles.",
  };

  const joinList = (items) =>
    items.length < 2 ? items.join("") : items.slice(0, -1).join(", ") + " and " + items[items.length - 1];

  function firstName(fullName) {
    const word = (fullName || "").trim().split(/\s+/)[0] || "";
    return /^[\p{L}][\p{L}\p{M}'’-]*$/u.test(word) ? word : "";
  }

  function missingDetails(f) {
    const missing = [];
    if (!f.jd_present) missing.push("the job description");
    if (f.salary_max == null) missing.push("the salary range");
    if (f.work_mode === "unknown") {
      missing.push(
        (f.location_present ? "" : "the location and ") +
          "whether it's remote, hybrid (and how many days a week in the office) or fully in office"
      );
    } else {
      if (!f.location_present) missing.push("where the role is based");
      if (f.work_mode === "hybrid" && f.days_in_office == null)
        missing.push("how many days a week are in the office");
    }
    return missing;
  }

  // criteria.minSalary has a number per work mode; null for office means never consider it.
  function decide(facts, context, criteria, templates) {
    const s = { ...DEFAULTS, ...templates };
    const { currency, minSalary } = criteria;
    const name = firstName(context.recruiterName);
    const fill = (template, missing) => {
      const values = {
        greeting: name ? `Hi ${name},` : "Hi,",
        thanks: context.iHaveReplied ? "Thanks for getting back to me." : "Thanks for reaching out!",
        missing: joinList(missing || []),
      };
      return template.replace(/\{(greeting|thanks|missing)\}/g, (_, key) => values[key]);
    };

    if (!facts.is_recruiter)
      return { kind: "none", reason: "This doesn't look like a message about a job." };

    if (facts.work_mode === "office" && minSalary.office == null)
      return { kind: "decline", reason: "Fully in office.", draft: fill(s.declineOfficeTemplate) };

    if (facts.salary_max != null) {
      if (facts.salary_period !== "year")
        return { kind: "review", reason: "The pay isn't a yearly salary, so I can't compare it with your minimum." };
      if (currency && facts.salary_currency && facts.salary_currency !== currency)
        return {
          kind: "review",
          reason: `The salary is in ${facts.salary_currency} but your minimum is in ${currency}.`,
        };
      // Until the work mode is known, only decline if it fails every minimum.
      const min =
        facts.work_mode === "unknown"
          ? Math.min(...Object.values(minSalary).filter((n) => n != null))
          : minSalary[facts.work_mode];
      // Judge the top of the range: 90-130k passes a 120k minimum.
      if (facts.salary_max < min)
        return {
          kind: "decline",
          reason: `Tops out at ${facts.salary_max.toLocaleString("en")}, below your ${min.toLocaleString("en")} minimum.`,
          draft: fill(s.declineSalaryTemplate),
        };
    }

    const missing = missingDetails(facts);
    if (missing.length)
      return { kind: "ask", reason: `Missing: ${joinList(missing)}.`, draft: fill(s.askTemplate, missing) };
    return { kind: "chat", reason: "All details are there and meet your criteria.", draft: fill(s.chatTemplate) };
  }

  root.RecruiterRules = { DEFAULTS, decide, firstName };
})(globalThis);
