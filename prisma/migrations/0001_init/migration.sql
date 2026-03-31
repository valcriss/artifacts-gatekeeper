CREATE TYPE "UserRole" AS ENUM ('guest', 'admin');
CREATE TYPE "ArtifactType" AS ENUM ('npm', 'python', 'docker');
CREATE TYPE "DecisionStatus" AS ENUM ('approved', 'warn', 'review', 'blocked');
CREATE TYPE "ApprovalRequestStatus" AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "password" TEXT NOT NULL,
  "role" "UserRole" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Artifact" (
  "id" TEXT PRIMARY KEY,
  "catalogKey" TEXT NOT NULL UNIQUE,
  "type" "ArtifactType" NOT NULL,
  "name" TEXT NOT NULL,
  "version" TEXT,
  "tag" TEXT,
  "digest" TEXT,
  "metadata" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "Decision" (
  "id" TEXT PRIMARY KEY,
  "artifactId" TEXT NOT NULL,
  "status" "DecisionStatus" NOT NULL,
  "effectiveStatus" "DecisionStatus" NOT NULL,
  "mode" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "breakdown" JSONB NOT NULL,
  "reasons" JSONB NOT NULL,
  "source" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Decision_artifactId_fkey"
    FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE
);

CREATE TABLE "OverrideDecision" (
  "id" TEXT PRIMARY KEY,
  "artifactId" TEXT NOT NULL,
  "status" "DecisionStatus" NOT NULL,
  "reason" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OverrideDecision_artifactId_fkey"
    FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE
);

CREATE TABLE "ApprovalRequest" (
  "id" TEXT PRIMARY KEY,
  "artifactId" TEXT NOT NULL,
  "requestedBy" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "ApprovalRequestStatus" NOT NULL DEFAULT 'pending',
  "reviewComment" TEXT,
  "reviewedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ApprovalRequest_artifactId_fkey"
    FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE
);

CREATE TABLE "AnalysisResult" (
  "id" TEXT PRIMARY KEY,
  "artifactId" TEXT NOT NULL,
  "summary" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnalysisResult_artifactId_fkey"
    FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id") ON DELETE CASCADE
);

CREATE TABLE "ScoringConfig" (
  "id" TEXT PRIMARY KEY,
  "version" INTEGER NOT NULL UNIQUE,
  "weights" JSONB NOT NULL,
  "thresholds" JSONB NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "AuditLog" (
  "id" TEXT PRIMARY KEY,
  "actorEmail" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

