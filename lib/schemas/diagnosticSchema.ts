import { z } from 'zod';

// 1. DiagnosticAnswerSchema — one student answer to one question
export const DiagnosticAnswerSchema = z.object({
  questionId: z.string(),
  questionOrder: z.number().int().min(1).max(8),
  questionText: z.string(),
  studentAnswer: z.string().min(1, 'Answer cannot be empty'),
  answeredAt: z.string().datetime(),
  styleSignals: z.record(z.number()).optional()
});
export type DiagnosticAnswer = z.infer<typeof DiagnosticAnswerSchema>;

// 2. ThinkingStyleSchema — the detected archetype
export const ThinkingStyleSchema = z.enum([
  'analogy', 
  'math', 
  'systems', 
  'code', 
  'trial_error'
]);
export type ThinkingStyle = z.infer<typeof ThinkingStyleSchema>;

// 3. ArchetypeDistributionSchema — confidence scores per style
export const ArchetypeDistributionSchema = z.object({
  analogy: z.number().min(0).max(1),
  math: z.number().min(0).max(1),
  systems: z.number().min(0).max(1),
  code: z.number().min(0).max(1),
  trial_error: z.number().min(0).max(1)
});
export type ArchetypeDistribution = z.infer<typeof ArchetypeDistributionSchema>;

// 4. DiagnosticSessionSchema — full session
export const DiagnosticSessionSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  status: z.enum(['in_progress', 'completed', 'abandoned']),
  currentQuestionIndex: z.number().int().min(0).max(8),
  answers: z.array(DiagnosticAnswerSchema),
  detectedArchetype: ThinkingStyleSchema.optional(),
  archetypeConfidence: z.number().min(0).max(1).optional(),
  archetypeDistribution: ArchetypeDistributionSchema.optional(),
  assignedTrack: z.enum(['beginner', 'coder', 'cs']).optional(),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional()
});
export type DiagnosticSession = z.infer<typeof DiagnosticSessionSchema>;

// 5. DiagnosticScoreResultSchema — what scoreDiagnosticTranscript returns
export const DiagnosticScoreResultSchema = z.object({
  detectedArchetype: ThinkingStyleSchema,
  archetypeConfidence: z.number().min(0).max(1),
  archetypeDistribution: ArchetypeDistributionSchema,
  assignedTrack: z.enum(['beginner', 'coder', 'cs']),
  reasoning: z.string(),
  startingConceptId: z.string()
});
export type DiagnosticScoreResult = z.infer<typeof DiagnosticScoreResultSchema>;

// 6. StartDiagnosticRequestSchema — body for /api/diagnostic/start
export const StartDiagnosticRequestSchema = z.object({
  userId: z.string().uuid().optional()
});
export type StartDiagnosticRequest = z.infer<typeof StartDiagnosticRequestSchema>;

// 7. RespondDiagnosticRequestSchema — body for /api/diagnostic/respond
export const RespondDiagnosticRequestSchema = z.object({
  sessionId: z.string().uuid(),
  questionId: z.string(),
  questionOrder: z.number().int().min(1).max(8),
  questionText: z.string(),
  studentAnswer: z.string().min(1)
});
export type RespondDiagnosticRequest = z.infer<typeof RespondDiagnosticRequestSchema>;

// 8. ScoreDiagnosticRequestSchema — body for /api/diagnostic/score
export const ScoreDiagnosticRequestSchema = z.object({
  sessionId: z.string().uuid()
});
export type ScoreDiagnosticRequest = z.infer<typeof ScoreDiagnosticRequestSchema>;
