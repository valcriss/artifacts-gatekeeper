ALTER TABLE "AnalysisResult"
ADD COLUMN "scanner" TEXT NOT NULL DEFAULT 'trivy',
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'completed',
ADD COLUMN "errorMessage" TEXT;
