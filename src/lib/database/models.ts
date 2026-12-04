import mongoose, { Schema, type Model } from 'mongoose';
import { DECISION_CATEGORIES, DECISION_STATUSES } from '@/types/memory';
import { AGENT_STATES } from '@/types/agent';

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    passwordHash: { type: String },
    image: { type: String },
    provider: { type: String, default: 'credentials' },
  },
  { timestamps: true },
);

const ProjectSchema = new Schema(
  {
    clientProjectId: { type: String, required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 1000 },
    framework: { type: String, default: 'unknown' },
    source: { type: String, enum: ['cloud'], default: 'cloud' },
  },
  { timestamps: true },
);
ProjectSchema.index({ ownerId: 1, clientProjectId: 1 }, { unique: true });

const ProjectFileMetadataSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    path: { type: String, required: true },
    language: { type: String, required: true },
    size: { type: Number, required: true },
    version: { type: Number, default: 1 },
    contentSnippet: { type: String, maxlength: 200000 },
  },
  { timestamps: true },
);
ProjectFileMetadataSchema.index({ projectId: 1, path: 1 }, { unique: true });

const DecisionMemorySchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    clientMemoryId: { type: String, required: true },
    title: { type: String, required: true },
    context: { type: String, required: true },
    decision: { type: String, required: true },
    rationale: { type: String, required: true },
    alternatives: [{ type: String }],
    consequences: [{ type: String }],
    affectedFiles: [{ type: String }],
    category: { type: String, enum: DECISION_CATEGORIES, required: true },
    status: { type: String, enum: DECISION_STATUSES, default: 'proposed', index: true },
    source: { type: String, enum: ['manual', 'agent', 'intent', 'chat'], default: 'manual' },
    projectVersion: { type: String },
  },
  { timestamps: true },
);
DecisionMemorySchema.index({ projectId: 1, clientMemoryId: 1 }, { unique: true });

const AgentTaskSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    clientTaskId: { type: String, required: true },
    prompt: { type: String, required: true },
    state: { type: String, enum: AGENT_STATES, required: true },
    planSummary: { type: String, default: '' },
    steps: [{ type: String }],
    error: { type: String },
  },
  { timestamps: true },
);
AgentTaskSchema.index({ projectId: 1, clientTaskId: 1 }, { unique: true });

const AgentMessageSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    taskId: { type: String },
    role: { type: String, enum: ['user', 'assistant', 'system'], required: true },
    content: { type: String, required: true },
  },
  { timestamps: true },
);

const IntentPlanSchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    clientPlanId: { type: String, required: true },
    prompt: { type: String, required: true },
    detectedIntent: { type: String, required: true },
    desiredOutcome: { type: String, required: true },
    proposedSolution: { type: String, required: true },
    filesAffected: [{ type: String }],
    status: { type: String, enum: ['draft', 'approved', 'rejected', 'converted'], default: 'draft' },
  },
  { timestamps: true },
);

const ProjectHistorySchema = new Schema(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, required: true },
    source: { type: String, enum: ['manual', 'agent', 'undo', 'import'], required: true },
    fileCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

const UserSettingsSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    preferredProvider: { type: String, enum: ['gemini', 'groq', 'ollama'], default: 'gemini' },
    preferredModel: { type: String, default: 'gemini-3.5-flash-lite' },
    editorFontSize: { type: Number, default: 13 },
    editorTabSize: { type: Number, default: 2 },
    allowCloudSync: { type: Boolean, default: false },
  },
  { timestamps: true },
);

function getModel<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}

export const UserModel = getModel('User', UserSchema);
export const ProjectModel = getModel('Project', ProjectSchema);
export const ProjectFileMetadataModel = getModel('ProjectFileMetadata', ProjectFileMetadataSchema);
export const DecisionMemoryModel = getModel('DecisionMemory', DecisionMemorySchema);
export const AgentTaskModel = getModel('AgentTask', AgentTaskSchema);
export const AgentMessageModel = getModel('AgentMessage', AgentMessageSchema);
export const IntentPlanModel = getModel('IntentPlan', IntentPlanSchema);
export const ProjectHistoryModel = getModel('ProjectHistory', ProjectHistorySchema);
export const UserSettingsModel = getModel('UserSettings', UserSettingsSchema);
