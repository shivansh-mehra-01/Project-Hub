using ProjectHub.Application.Common.Models;

namespace ProjectHub.Infrastructure.Services.Evaluation;

public class EvaluationPlanValidationService
{
    public PlanValidationResultDto Validate(SaveEvaluationPlanRequest plan)
    {
        var errors = new List<string>();
        var warnings = new List<string>();

        if (string.IsNullOrWhiteSpace(plan.Title))
            errors.Add("Evaluation plan title is required.");

        if (plan.DeclaredMaxMarks <= 0)
            errors.Add("Declared maximum marks must be greater than 0.");

        if (plan.Stages == null || plan.Stages.Count == 0)
        {
            errors.Add("At least one evaluation stage is required before publishing.");
            return new PlanValidationResultDto { IsValid = false, Errors = errors, Warnings = warnings };
        }

        decimal totalStageMarks = 0m;
        var stageOrderSet = new HashSet<int>();

        for (int i = 0; i < plan.Stages.Count; i++)
        {
            var stage = plan.Stages[i];
            var order = stage.OrderIndex > 0 ? stage.OrderIndex : i + 1;
            if (!stageOrderSet.Add(order))
                errors.Add($"Duplicate stage order index {order} on stage '{stage.Title}'.");

            if (string.IsNullOrWhiteSpace(stage.Title) || stage.Title.Trim().Length < 2)
                errors.Add($"Stage {i + 1} must have a valid title (minimum 2 characters).");

            if (stage.StartDateUtc.HasValue && stage.SubmissionDeadlineUtc.HasValue &&
                stage.SubmissionDeadlineUtc.Value <= stage.StartDateUtc.Value)
            {
                errors.Add($"Stage '{stage.Title}': Submission deadline must be after the start date.");
            }

            if (stage.SubmissionDeadlineUtc.HasValue && stage.EvaluationDateUtc.HasValue &&
                stage.EvaluationDateUtc.Value < stage.SubmissionDeadlineUtc.Value)
            {
                warnings.Add($"Stage '{stage.Title}': Evaluation date is earlier than the submission deadline.");
            }

            if (stage.IsGraded)
            {
                if (stage.MaxMarks <= 0)
                    errors.Add($"Graded stage '{stage.Title}' must have positive maximum marks.");

                totalStageMarks += stage.MaxMarks;

                var reqMarks = stage.Requirements
                    .Where(r => r.FlexibleGroupId == null && r.EvaluationMethod is "FixedAfterApproval" or "ManualMarks")
                    .Sum(r => r.MaxMarks);
                var groupMarks = stage.FlexibleGroups.Sum(g => g.MaxMarks);
                var rubricMarks = stage.RubricCriteria.Sum(c => c.MaxMarks);
                var configuredTotal = reqMarks + groupMarks + rubricMarks;

                if (configuredTotal != stage.MaxMarks)
                {
                    errors.Add(
                        $"Stage '{stage.Title}': Configured assessment marks ({configuredTotal:0.##}) do not match stage maximum marks ({stage.MaxMarks:0.##}).");
                }
            }
            else if (stage.MaxMarks != 0)
            {
                warnings.Add($"Ungraded stage '{stage.Title}' has MaxMarks={stage.MaxMarks}; ungraded stages should typically have 0 marks.");
            }

            foreach (var group in stage.FlexibleGroups)
            {
                if (group.MaxMarks <= 0)
                    errors.Add($"Flexible group '{group.Name}' in '{stage.Title}' must have positive maximum marks.");
                if (group.MinRequiredSelections <= 0)
                    errors.Add($"Flexible group '{group.Name}' in '{stage.Title}' must require at least 1 artifact selection.");
                if (group.MinRequiredSelections > group.MaxAllowedSelections)
                    errors.Add($"Flexible group '{group.Name}' in '{stage.Title}': Minimum selections cannot exceed maximum allowed selections.");
                if (!group.AllowCustomArtifacts && group.AvailableOptions.Count < group.MinRequiredSelections)
                    errors.Add($"Flexible group '{group.Name}' in '{stage.Title}': Not enough artifact options ({group.AvailableOptions.Count}) to satisfy minimum required ({group.MinRequiredSelections}).");
                if (group.MarksPerArtifact <= 0)
                    errors.Add($"Flexible group '{group.Name}' in '{stage.Title}' must have positive marks per artifact.");
                if (group.MarksPerArtifact * group.MinRequiredSelections > group.MaxMarks)
                    errors.Add($"Flexible group '{group.Name}' in '{stage.Title}': Minimum required artifacts × marks per artifact exceeds group maximum ({group.MaxMarks:0.##}).");
            }

            foreach (var req in stage.Requirements)
            {
                if (string.IsNullOrWhiteSpace(req.Title))
                    errors.Add($"Every requirement in '{stage.Title}' must have a title.");
                if (!req.AllowFileSubmission && !req.AllowUrlSubmission && !req.AllowTextSubmission && !req.AllowExistingDeliverableRef)
                    errors.Add($"Requirement '{req.Title}' in '{stage.Title}' must allow at least one submission format (File, URL, Text, or Existing Deliverable).");
            }
        }

        if (totalStageMarks != plan.DeclaredMaxMarks)
        {
            errors.Add($"Sum of graded stage marks ({totalStageMarks:0.##}) does not match declared plan maximum ({plan.DeclaredMaxMarks:0.##}).");
        }

        // Dependency graph validation (cycle & invalid reference detection)
        var adjacency = new Dictionary<int, List<int>>();
        foreach (var dep in plan.Dependencies)
        {
            var target = dep.StageOrderIndex ?? 0;
            var prereq = dep.PrerequisiteStageOrderIndex ?? 0;

            if (target <= 0 || !stageOrderSet.Contains(target))
            {
                errors.Add($"Dependency references an invalid target stage order ({target}).");
                continue;
            }

            if (dep.DependencyType is "PreviousStageCompleted" or "PrerequisiteStageCompleted" or "GuideApproval" or "EvaluationCompleted" or "MinimumMarks")
            {
                if (prereq <= 0 || !stageOrderSet.Contains(prereq))
                {
                    errors.Add($"Stage {target} dependency references a non-existent prerequisite stage ({prereq}).");
                    continue;
                }
                if (prereq == target)
                {
                    errors.Add($"Stage {target} cannot depend on itself.");
                    continue;
                }
                if (!adjacency.TryGetValue(target, out var list))
                {
                    list = new List<int>();
                    adjacency[target] = list;
                }
                list.Add(prereq);
            }
        }

        // DFS cycle check
        var state = new Dictionary<int, int>(); // 0=unvisited, 1=visiting, 2=visited
        bool HasCycle(int node)
        {
            state[node] = 1;
            if (adjacency.TryGetValue(node, out var neighbors))
            {
                foreach (var next in neighbors)
                {
                    var nextState = state.GetValueOrDefault(next, 0);
                    if (nextState == 1) return true;
                    if (nextState == 0 && HasCycle(next)) return true;
                }
            }
            state[node] = 2;
            return false;
        }

        foreach (var node in stageOrderSet)
        {
            if (state.GetValueOrDefault(node, 0) == 0 && HasCycle(node))
            {
                errors.Add("Circular stage dependency detected. Dependencies must form an acyclic workflow.");
                break;
            }
        }

        return new PlanValidationResultDto
        {
            IsValid = errors.Count == 0,
            Errors = errors,
            Warnings = warnings
        };
    }
}
