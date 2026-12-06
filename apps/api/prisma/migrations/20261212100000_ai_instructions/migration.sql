CREATE TABLE "AiInstruction" (
    "slot" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiInstruction_pkey" PRIMARY KEY ("slot")
);
