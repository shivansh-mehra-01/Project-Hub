using System.Text.Json;
using ProjectHub.Application.Common.Models;

namespace ProjectHub.Infrastructure.Services.Evaluation;

public static class EvaluationTemplateFactory
{
    public static readonly List<string> DefaultTechnicalArtifactOptions = new()
    {
        "Data Flow Diagram (DFD)",
        "Entity Relationship Diagram (ERD)",
        "Use Case Diagram",
        "Flowchart",
        "Sequence Diagram",
        "Class Diagram",
        "Activity Diagram",
        "Component Diagram",
        "State Machine Diagram",
        "Database Schema",
        "System Architecture",
        "API Architecture",
        "ML Pipeline Diagram",
        "Model Architecture",
        "Data Processing Pipeline",
        "Circuit Diagram",
        "Hardware Architecture",
        "Network Architecture",
        "Deployment Diagram",
        "Threat Model",
        "Research Methodology Diagram",
        "Custom Technical Artifact"
    };

    public static SaveEvaluationPlanRequest CreateEngineeringDefaultTemplate(string trackName)
    {
        var now = DateTime.UtcNow.Date;
        return new SaveEvaluationPlanRequest
        {
            Title = $"{trackName} — Engineering Project Evaluation Plan",
            Description = "Configurable 5-stage engineering project evaluation workflow with pre-presentation documentation, flexible design artifacts, two presentations, and final individual assessment.",
            TemplateKey = "engineering-default",
            DeclaredMaxMarks = 100m,
            RoundingPolicy = "TwoDecimals",
            ChangeSummary = "Initialized from Engineering Project — Two Presentations & Final Evaluation template.",
            Stages = new List<EvaluationStageConfigDto>
            {
                new()
                {
                    OrderIndex = 1,
                    Title = "Pre-Presentation 1 Documentation",
                    Description = "Ensure students complete project analysis, research, requirements, planning, and technical design before Presentation 1.",
                    Instructions = "Submit all required planning documents and select 4 applicable technical design artifacts for Guide review.",
                    StageType = "Documentation",
                    EvaluatorType = "FacultyGuide",
                    ReviewerRole = "FacultyGuide",
                    IsGraded = true,
                    MaxMarks = 15m,
                    AssessmentScope = "Team",
                    StartDateUtc = now,
                    SubmissionDeadlineUtc = now.AddDays(21),
                    ExemptionPolicy = "EquivalentAlternative",
                    Requirements = new List<EvaluationRequirementDto>
                    {
                        new() { OrderIndex = 1, Title = "Problem Statement & Objectives", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 2m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true },
                        new() { OrderIndex = 2, Title = "Literature Survey", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 2m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true },
                        new() { OrderIndex = 3, Title = "Software Requirements Specification (SRS)", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 3m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true },
                        new() { OrderIndex = 4, Title = "System Architecture", RequirementType = "TechnicalArtifact", EvaluationMethod = "FixedAfterApproval", MaxMarks = 2m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true },
                        new() { OrderIndex = 5, Title = "Technical Design Diagrams (DFD / ERD / Pipeline / Circuit)", RequirementType = "TechnicalArtifact", EvaluationMethod = "FixedAfterApproval", MaxMarks = 4m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true },
                        new() { OrderIndex = 6, Title = "Technology Stack", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 1m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true },
                        new() { OrderIndex = 7, Title = "Development Roadmap", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 1m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true },
                    }
                },
                new()
                {
                    OrderIndex = 2,
                    Title = "Presentation 1 — Partial Implementation",
                    Description = "Evaluate initial technical understanding and partial working implementation (30–50% target scope).",
                    Instructions = "Upload your Presentation 1 deck and partial prototype/repository links once Stage 1 is approved.",
                    StageType = "Presentation",
                    EvaluatorType = "VivaPanel",
                    ReviewerRole = "HodOrCoordinator",
                    IsGraded = true,
                    MaxMarks = 20m,
                    AssessmentScope = "Hybrid",
                    ImplementationTargetPct = 40,
                    StartDateUtc = now.AddDays(22),
                    SubmissionDeadlineUtc = now.AddDays(35),
                    EvaluationDateUtc = now.AddDays(38),
                    Requirements = new List<EvaluationRequirementDto>
                    {
                        new() { OrderIndex = 1, Title = "Presentation 1 PPT / PDF", RequirementType = "Presentation", EvaluationMethod = "UngradedApproval", MaxMarks = 0m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, ReviewerRole = "FacultyGuide" },
                        new() { OrderIndex = 2, Title = "Partial Working Prototype & Presentation Score", RequirementType = "Repository", EvaluationMethod = "ManualMarks", MaxMarks = 20m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, AllowUrlSubmission = true, ReviewerRole = "HodOrCoordinator" },
                    }
                },
                new()
                {
                    OrderIndex = 3,
                    Title = "Development & Testing",
                    Description = "Ensure complete project development, validation, and resolution of Presentation 1 feedback before Presentation 2.",
                    Instructions = "Submit implementation evidence, repository/source code, testing report, feedback resolution, and updated documentation.",
                    StageType = "Development",
                    EvaluatorType = "FacultyGuide",
                    ReviewerRole = "FacultyGuide",
                    IsGraded = true,
                    MaxMarks = 10m,
                    AssessmentScope = "Team",
                    StartDateUtc = now.AddDays(39),
                    SubmissionDeadlineUtc = now.AddDays(65),
                    Requirements = new List<EvaluationRequirementDto>
                    {
                        new() { OrderIndex = 1, Title = "Complete Project Implementation", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 3m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "pdf,zip", AllowFileSubmission = true, AllowUrlSubmission = true },
                        new() { OrderIndex = 2, Title = "GitHub Repository / Source Code Evidence", RequirementType = "Repository", EvaluationMethod = "FixedAfterApproval", MaxMarks = 2m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "zip,pdf", AllowFileSubmission = true, AllowUrlSubmission = true, AllowExistingDeliverableRef = true },
                        new() { OrderIndex = 3, Title = "Testing & Validation Report", RequirementType = "Report", EvaluationMethod = "FixedAfterApproval", MaxMarks = 2m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "pdf,docx", AllowFileSubmission = true },
                        new() { OrderIndex = 4, Title = "Presentation 1 Feedback Resolution", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 2m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true },
                        new() { OrderIndex = 5, Title = "Updated Technical Documentation", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 1m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "pdf,docx", AllowFileSubmission = true },
                    }
                },
                new()
                {
                    OrderIndex = 4,
                    Title = "Presentation 2 — Complete Implementation",
                    Description = "Evaluate the completed engineering project, functionality, reliability, and individual understanding.",
                    Instructions = "Upload Presentation 2 deck and completed project demonstration/deployment evidence.",
                    StageType = "Presentation",
                    EvaluatorType = "VivaPanel",
                    ReviewerRole = "HodOrCoordinator",
                    IsGraded = true,
                    MaxMarks = 25m,
                    AssessmentScope = "Hybrid",
                    ImplementationTargetPct = 100,
                    StartDateUtc = now.AddDays(66),
                    SubmissionDeadlineUtc = now.AddDays(80),
                    EvaluationDateUtc = now.AddDays(83),
                    Requirements = new List<EvaluationRequirementDto>
                    {
                        new() { OrderIndex = 1, Title = "Presentation 2 PPT / PDF", RequirementType = "Presentation", EvaluationMethod = "UngradedApproval", MaxMarks = 0m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, ReviewerRole = "FacultyGuide" },
                        new() { OrderIndex = 2, Title = "Completed Project Demo & Presentation Score", RequirementType = "DemoVideo", EvaluationMethod = "ManualMarks", MaxMarks = 25m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, AllowUrlSubmission = true, ReviewerRole = "HodOrCoordinator" },
                    }
                },
                new()
                {
                    OrderIndex = 5,
                    Title = "Final Evaluation",
                    Description = "Assess final project deliverables, technical documentation, demonstration video, final viva, and individual contribution.",
                    Instructions = "Submit all final deliverables for Guide verification prior to Final Viva & Individual Assessment.",
                    StageType = "FinalEvaluation",
                    EvaluatorType = "VivaPanel",
                    ReviewerRole = "HodOrCoordinator",
                    IsGraded = true,
                    MaxMarks = 30m,
                    AssessmentScope = "Hybrid",
                    StartDateUtc = now.AddDays(84),
                    SubmissionDeadlineUtc = now.AddDays(98),
                    EvaluationDateUtc = now.AddDays(102),
                    Requirements = new List<EvaluationRequirementDto>
                    {
                        new() { OrderIndex = 1, Title = "Final Project Report", RequirementType = "Report", EvaluationMethod = "FixedAfterApproval", MaxMarks = 8m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, ReviewerRole = "FacultyGuide" },
                        new() { OrderIndex = 2, Title = "GitHub Repository / Source Code", RequirementType = "Repository", EvaluationMethod = "FixedAfterApproval", MaxMarks = 4m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, AllowUrlSubmission = true, AllowExistingDeliverableRef = true, ReviewerRole = "FacultyGuide" },
                        new() { OrderIndex = 3, Title = "Project Demonstration Video", RequirementType = "DemoVideo", EvaluationMethod = "FixedAfterApproval", MaxMarks = 3m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, AllowUrlSubmission = true, ReviewerRole = "FacultyGuide" },
                        new() { OrderIndex = 4, Title = "Deployment / Installation Guide", RequirementType = "Document", EvaluationMethod = "FixedAfterApproval", MaxMarks = 2m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, AllowUrlSubmission = true, ReviewerRole = "FacultyGuide" },
                        new() { OrderIndex = 5, Title = "Final Viva & Individual Contribution", RequirementType = "Viva", EvaluationMethod = "ManualMarks", MaxMarks = 13m, IsMandatory = true, BlocksNextStage = true, AllowedFormats = "*", AllowFileSubmission = true, AllowUrlSubmission = true, ReviewerRole = "HodOrCoordinator" },
                    }
                }
            },
            Dependencies = new List<StageDependencyDto>
            {
                new() { StageOrderIndex = 2, PrerequisiteStageOrderIndex = 1, DependencyType = "PreviousStageCompleted", IsBlocking = true, Description = "Presentation 1 unlocks after Pre-Presentation 1 Documentation is approved." },
                new() { StageOrderIndex = 3, PrerequisiteStageOrderIndex = 2, DependencyType = "PreviousStageCompleted", IsBlocking = true, Description = "Development & Testing unlocks after Presentation 1 evaluation." },
                new() { StageOrderIndex = 4, PrerequisiteStageOrderIndex = 3, DependencyType = "PreviousStageCompleted", IsBlocking = true, Description = "Presentation 2 unlocks after Development & Testing approvals." },
                new() { StageOrderIndex = 5, PrerequisiteStageOrderIndex = 4, DependencyType = "PreviousStageCompleted", IsBlocking = true, Description = "Final Evaluation unlocks after Presentation 2 evaluation." },
            }
        };
    }

    public static SaveEvaluationPlanRequest CreateBlankTemplate(string trackName)
    {
        return new SaveEvaluationPlanRequest
        {
            Title = $"{trackName} — Custom Evaluation Plan",
            Description = "Custom evaluation plan built from scratch.",
            TemplateKey = "blank",
            DeclaredMaxMarks = 100m,
            RoundingPolicy = "TwoDecimals",
            ChangeSummary = "Initialized blank evaluation plan.",
            Stages = new List<EvaluationStageConfigDto>(),
            Dependencies = new List<StageDependencyDto>()
        };
    }
}
