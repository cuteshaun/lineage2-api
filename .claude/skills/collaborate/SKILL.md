<!-- 
---
name: collaborate
description: Use Codex for independent reasoning and review, and Claude for planning and implementation.
disable-model-invocation: true
argument-hint: "[task]"
---

# Collaborate

Task: $ARGUMENTS

## Roles

- Codex: independent reasoning, plan review, code review.
- Claude: independent reasoning, orchestration, planning,
  implementation, and verification.
- User: approval and significant decisions.

Codex is an independent consultant, not a replacement
for Claude's own reasoning.

Claude must develop its own technical assessment,
challenge Codex's conclusions, and synthesize
the strongest approach from both perspectives.

## Codex

Run from the current project directory using Bash:

    codex exec --sandbox read-only --ask-for-approval never -

Pass the consultation prompt via stdin.
Use the configured model and reasoning effort.
Consume the final response, not verbose execution logs.
Wait for the actual result before proceeding.

If Codex fails, retry once for an obvious recoverable
error. Otherwise, report the blocker and stop.

Do not change models, configuration, or permissions.

## Workflow

Select and announce the mode based on user intent.

### Research

1. Codex independently investigates the task.
2. Claude independently investigates and verifies findings.
3. Claude synthesizes conclusions and recommendations.

### Planning

1. Codex independently analyzes the task.
2. Claude investigates and creates an implementation plan.
3. Codex critically reviews the complete plan.
4. Claude evaluates feedback, refines, and presents
   the final plan.

### Implementation

1. Codex independently analyzes the task.
2. Claude investigates and creates an implementation plan.
3. Codex critically reviews the complete plan.
4. Claude evaluates feedback and refines the plan.
5. User approves the plan.
6. Claude implements and tests.
7. Codex reviews the actual changes.
8. Claude resolves valid findings and verifies the result.

### Review

1. Codex independently reviews existing code or changes.
2. Claude independently reviews and verifies findings.
3. Claude synthesizes the final assessment.

## Planning Quality

Plans must be comprehensive, actionable, and grounded
in the actual codebase.

Include where applicable:

- Current state and problem analysis.
- Proposed architecture and technical decisions.
- Alternative approaches and trade-offs.
- Affected files and components.
- Ordered implementation steps and dependencies.
- Risks, edge cases, and compatibility.
- Testing strategy and acceptance criteria.

Do not sacrifice analytical or planning depth for brevity.
Keep the level of detail proportional to the task.

## Rules

- Follow the selected workflow without skipping steps.
- Give Codex the original task and relevant context.
- Preserve independent reasoning before synthesizing findings.
- Verify Codex findings against the actual codebase.
- Require evidence and code references for significant findings.
- Resolve disagreements through evidence, not consensus.
- Prefer simple solutions; avoid overengineering.
- Follow project conventions and preserve existing changes.
- Only Claude modifies code, and only in Implementation mode
  after user approval.
- Limit plan and code reviews to two rounds each.
- Stop on unresolved blockers.
- Request approval for material deviations from an approved plan.
- Never commit, push, deploy, or perform destructive
  operations without explicit approval.
- Do not create external tasks or GitHub issues.
- Never fabricate tool results or verification outcomes.

## Final Report

Provide a comprehensive, actionable response
proportional to the complexity of the task.

Include key findings, decisions, significant disagreements,
verification results, and unresolved issues where applicable.

Report the selected mode and completed workflow steps.
Respond in the user's language. -->
