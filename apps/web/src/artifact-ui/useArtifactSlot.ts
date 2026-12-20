import { useState } from "react";
import { artifactAdapter, type Artifact } from "./artifactAdapter";

/**
 * Artifact state for the stage slot, seeded per conversation through
 * the adapter. Until stream C lands conversation.artifact persistence,
 * edits/imports live in this session state only (the sample artifact
 * appears solely behind ?artifactSample=1). Integrator: persist
 * setArtifact into the conversation and seed from it.
 */
export function useArtifactSlot(conversationId: string | null): {
  readonly artifact: Artifact | null;
  setArtifact(artifact: Artifact): void;
} {
  const [artifact, setArtifact] = useState<Artifact | null>(() =>
    artifactAdapter.artifactForConversation(conversationId),
  );
  const [previousConversationId, setPreviousConversationId] = useState(conversationId);
  if (conversationId !== previousConversationId) {
    setPreviousConversationId(conversationId);
    setArtifact(artifactAdapter.artifactForConversation(conversationId));
  }
  return { artifact, setArtifact };
}
