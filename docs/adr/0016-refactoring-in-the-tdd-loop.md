# ADR-016: Refactoring happens in review, outside the red → green loop

- **Status:** Accepted (2026-12-14).
- **Rules:** [`tech-stack.md` §6, Refactoring](../constitution/tech-stack.md#refactoring), the `sdd-workflow` skill (Implementation step 2, Validation step 1).

## Context

The constitution said every slice is built with Red-Green-Refactor (`tech-stack.md` §1, `roadmap.md`). The workflow built that step with Matt Pocock's `tdd` skill, which had dropped refactoring from the loop in June 2026: "Refactoring is not part of the loop. It belongs to the review stage (see the `code-review` skill)". The two texts contradicted each other. The `code-review` skill reports findings, each a Fowler smell with its "how to fix", but applies none, and no workflow step said who applies them. This decision sets how every phase from `fp-02b` on is built.

Inputs to the debate:

- **Past experience:** the user practised refactoring in each cycle, Beck style.
- **The user's worries:**
  - agent noise: restructuring too much, or changing the design without asking;
  - the project saying one thing and an installed skill another, with the agent following the skill;
  - review findings left in a report nobody applies.
- **The user's question:** whether the loop is redundant when the agent writes the code, given that the spec and plan mode settle the design before implementation and `code-review` checks it afterwards.
- **Project facts:**
  - `fp-02a` (PR #3) carried about seventeen `refactor(api):` commits, and almost all came from review comments; none came from the loop.
  - Specs already name the level each acceptance criterion is tested at (`fp-02b` AC-3: "Unit tests with fakes"; AC-5: integration "Against real PostgreSQL").
  - The `tdd` skill's `mocking.md` allows mocking the database "sometimes", which ADR-011 rules out.
  - Its description still triggers on "red-green-refactor" while its body says the opposite (mattpocock/skills issue #589).

## Decision

1. **The loop is red → green only.** One behavior per cycle:
   - **Red:** write a test, seen failing for the expected reason, through the seams the spec's acceptance criteria name. A test at any other seam is asked first.
   - **Green:** write just enough code to pass it.
2. **Refactoring happens in Validation, through `code-review`.** The agent presents every finding with a recommendation. The user picks which to apply. The agent applies each accepted one in its own commit (`refactor:` for a structural change), with the tests green, before running the full suite.
3. **The loop lives in `sdd-workflow`,** written in our own words (charliemc/agent-skills PR #9). The `tdd` skill is no longer cited and is uninstalled. `codebase-design` stays as an optional aid for structural choices.
4. **Delegation grows with the conventions.** As agreed conventions accumulate, more kinds of findings may be applied without asking. Each widening is its own decision.

## Considered Options

### A. Status quo: Red-Green-Refactor in the docs, review-only in the skill

- **Con:** the contradiction the user worried about; which rule the agent follows depends on what it read last.

**Rejected.**

### B. Classic Red-Green-Refactor in every cycle

How Beck, Fowler and Martin describe TDD, and Beck's own instruction to his coding agent.

- **Pro:** the code stays clean while it grows, so the agent reads less mess in later cycles. Beck's first agent attempts "accumulated so much complexity that the genie completely stalled".
- **Pro:** the literature is unanimous. Fowler calls neglecting the third step "the most common way to screw up TDD". Martin calls deferred refactoring "something done late (and therefore optionally)".
- **Con:** agents rarely perform it, which is why Pocock removed it. An open-ended step also invites the noise the user worried about.

**Rejected.**

### C'. Red → green, with refactoring only in a review whose accepted findings are applied (chosen)

Pocock's approach, plus a step that applies the findings.

- **Pro:** the simplest loop. Design is settled in the spec and plan mode, and the review is mandatory, so deferred refactoring is not optional. Martin's and Fowler's objection was aimed at refactoring left to "another day".
- **Pro:** it matches this project's history, where refactors came from review.
- **Pro:** each slice is one small pull request, which bounds the mess a slice can accumulate before review.
- **Con:** it goes against Beck, Fowler and Martin, and the review meets more mechanical findings (duplication, names).

**Chosen.**

### D. A bounded tidy-up after each green

A refactor step limited to the code and tests the cycle wrote, without behavior changes, committed apart as `refactor:`. Structural changes would be asked, never made in the loop.

- **Pro:** closer to the literature, and the limits answer the noise worry.
- **Con:** it overlaps with a review that is now mandatory and applied, adds rules about the step's scope, and depends on a step agents tend to skip.

The user chose D first, then **rejected** it in favour of C' to keep the flow simple.

### Test after the code

Implement each criterion, then write its tests.

- **Pro:** faster. Fucci et al. found that, for human developers, test-first vs test-last order mattered less than small, steady cycles.
- **Con:** no test is ever seen failing. Tests written after the code tend to confirm what the code does rather than what the spec asks, and a diff review cannot tell whether a test would have failed.

**Rejected:** seeing red is the one thing the spec, the plan and the review do not provide.

### Keep the `tdd` skill and override it from `tech-stack.md`

- **Con:** with C' its refactoring rule agrees with the project, but its `mocking.md` still conflicts with ADR-011. Its rules changed upstream once and can again, and its useful core fits in a few lines.

**Rejected** in favour of owning the loop in `sdd-workflow`.

## Consequences

- `tech-stack.md` §1 and `roadmap.md` describe a test-first red → green loop. §6 gains a short Refactoring section pointing here and to `sdd-workflow`.
- From `fp-02b` on, implementation commits are `feat:` and `test:`. `refactor:` commits come from the review, one per accepted finding.
- `sdd-workflow` (charliemc/agent-skills PR #9) defines the loop and the review step. The `tdd` skill is uninstalled. `codebase-design` is cited only as an optional aid in "Surface structural choices".
- `docs/adr/0011-test-doubles.md` still cites the `tdd` skill as one of its sources; it stays as a record of that debate.

## Sources

- Kent Beck, [_Test-Driven Development: By Example_](https://www.oreilly.com/library/view/test-driven-development/0321146530/) (2002): the mantra "Red/green/refactor", with the third step "Eliminate all of the duplication created in merely getting the test to work".
- Kent Beck, [_Tidy First?_](https://www.oreilly.com/library/view/tidy-first/9781098151232/) (2023): structure and behavior changes go in separate commits or pull requests; tidy first, after, later or never.
- Kent Beck, [Augmented Coding: Beyond the Vibes](https://newsletter.kentbeck.com/p/augmented-coding-beyond-the-vibes) (2025): his agent prompt says "Always follow the TDD cycle: Red → Green → Refactor" and "Never mix structural and behavioral changes in the same commit". He watched for "functionality I hadn't asked for" and for the agent "disabling or deleting tests".
- Martin Fowler, [Test Driven Development](https://martinfowler.com/bliki/TestDrivenDevelopment.html) (2023): "The most common way that I hear to screw up TDD is neglecting the third step."
- Martin Fowler, [Workflows of Refactoring](https://martinfowler.com/articles/workflowsOfRefactoring/) (2014): two hats, refactoring only on green; a refactoring too big for the moment is noted and done "after finishing the feature".
- Martin Fowler, [Opportunistic Refactoring](https://martinfowler.com/bliki/OpportunisticRefactoring.html) (2011): fix it "within a few minutes"; "another day often doesn't come".
- Robert C. Martin, [The Cycles of TDD](https://blog.cleancoder.com/uncle-bob/2014/12/17/TheCyclesOfTDD) (2014): the Red/Green/Refactor cycle takes "on the order of a minute"; refactoring is "a continuous in-process activity, not something that is done late (and therefore optionally)".
- Matt Pocock / AI Hero, [the `tdd` skill](https://www.aihero.dev/skills-tdd.md) (2026): refactoring was dropped in June 2026 "because agents almost never performed it, and because review and implementation work better as separate sessions". [Issue #589](https://github.com/mattpocock/skills/issues/589): the description still says red-green-refactor.
- Fucci et al., [A Dissection of the Test-Driven Development Process: Does It Really Matter to Test-First or to Test-Last?](https://arxiv.org/abs/1611.05994) (IEEE TSE, 2017): quality and productivity were associated with granularity and uniformity, while sequencing had no important role.
- Anthropic, [Claude Code: Best practices for agentic coding](https://www.anthropic.com/engineering/claude-code-best-practices) (2025, now maintained in the [Claude Code docs](https://code.claude.com/docs/en/best-practices)): the "Write tests, commit; code, iterate, commit" workflow asks the agent to write tests, confirm they fail, and only then write the code that passes them.
