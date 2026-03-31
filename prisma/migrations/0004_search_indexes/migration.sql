CREATE INDEX "Artifact_type_idx" ON "Artifact"("type");
CREATE INDEX "Artifact_name_idx" ON "Artifact"("name");
CREATE INDEX "Artifact_version_idx" ON "Artifact"("version");
CREATE INDEX "Artifact_tag_idx" ON "Artifact"("tag");
CREATE INDEX "Artifact_digest_idx" ON "Artifact"("digest");
CREATE INDEX "Artifact_createdAt_idx" ON "Artifact"("createdAt");

CREATE INDEX "Decision_artifactId_createdAt_idx" ON "Decision"("artifactId", "createdAt");
CREATE INDEX "Decision_effectiveStatus_score_idx" ON "Decision"("effectiveStatus", "score");

CREATE INDEX "ApprovalRequest_status_createdAt_idx" ON "ApprovalRequest"("status", "createdAt");
CREATE INDEX "AnalysisResult_artifactId_createdAt_idx" ON "AnalysisResult"("artifactId", "createdAt");
CREATE INDEX "AuditLog_targetType_targetId_createdAt_idx" ON "AuditLog"("targetType", "targetId", "createdAt");
