import { useCallback } from "react";
import { decisionKeyId } from "./keyVault";
import { useKeySlot } from "./settings-ui/useKeySlot";
import type { SettingsView } from "./types";

/** Chat + decision API-key slots (see settings-ui/useKeySlot for handling). */
export interface KeyDraftsController {
  readonly keyDraft: string;
  readonly decisionKeyDraft: string;
  readonly hasSavedKey: boolean;
  readonly hasSavedDecisionKey: boolean;
  loadSavedKeys(view: SettingsView): Promise<void>;
  onProviderSelected(id: string): void;
  onDecisionSelected(id: string): void;
  setKeyDraft(key: string): void;
  clearKey(): void;
  setDecisionKeyDraft(key: string): void;
  clearDecisionKey(): void;
  rewriteRemember(remember: boolean): void;
  /** Copy chat key to the decision vault slot (ref-to-vault; never rendered/logged). */
  copyChatKeyToDecision(decisionProviderId: string): boolean;
  resolveApiKey(): string | null;
  resolveDecisionApiKey(): string | null;
}

export function useKeyDrafts(getSettings: () => SettingsView): KeyDraftsController {
  const remember = useCallback(() => getSettings().rememberKey, [getSettings]);
  const chat = useKeySlot(
    useCallback(() => getSettings().provider.id, [getSettings]),
    remember,
  );
  const decision = useKeySlot(
    useCallback(() => decisionKeyId(getSettings().decisionProvider.id), [getSettings]),
    remember,
  );
  const { loadSaved: loadChat, select: selectChat, resolve: resolveApiKey } = chat;
  const { loadSaved: loadDecision, select: selectDecision, adopt: adoptDecision } = decision;
  const { rewriteRemember: rewriteChat } = chat;
  const { rewriteRemember: rewriteDecision } = decision;

  const loadSavedKeys = useCallback(
    async (view: SettingsView) => {
      await Promise.all([
        loadChat(view.provider.id),
        loadDecision(decisionKeyId(view.decisionProvider.id)),
      ]);
    },
    [loadChat, loadDecision],
  );

  const onDecisionSelected = useCallback(
    (id: string) => selectDecision(decisionKeyId(id)),
    [selectDecision],
  );

  const rewriteRemember = useCallback(
    (nextRemember: boolean) => {
      rewriteChat(nextRemember);
      rewriteDecision(nextRemember);
    },
    [rewriteChat, rewriteDecision],
  );

  const copyChatKeyToDecision = useCallback(
    (decisionProviderId: string): boolean => {
      const key = resolveApiKey();
      if (key === null || key.length === 0) return false;
      adoptDecision(key, decisionKeyId(decisionProviderId));
      return true;
    },
    [adoptDecision, resolveApiKey],
  );

  return {
    keyDraft: chat.draft,
    decisionKeyDraft: decision.draft,
    hasSavedKey: chat.hasSaved,
    hasSavedDecisionKey: decision.hasSaved,
    loadSavedKeys,
    onProviderSelected: selectChat,
    onDecisionSelected,
    setKeyDraft: chat.setDraft,
    clearKey: chat.clear,
    setDecisionKeyDraft: decision.setDraft,
    clearDecisionKey: decision.clear,
    rewriteRemember,
    copyChatKeyToDecision,
    resolveApiKey,
    resolveDecisionApiKey: decision.resolve,
  };
}
