CREATE TABLE "ArtifactFile" (
  "id" TEXT NOT NULL,
  "artifactId" TEXT NOT NULL,
  "version" TEXT,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "platform" TEXT,
  "requiresPython" TEXT,
  "yanked" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ArtifactFile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ArtifactFile_artifactId_idx" ON "ArtifactFile"("artifactId");

ALTER TABLE "ArtifactFile"
ADD CONSTRAINT "ArtifactFile_artifactId_fkey"
FOREIGN KEY ("artifactId") REFERENCES "Artifact"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
