import { useEffect, useMemo, useState } from "react";
import { ConceptList } from "./ConceptList";
import { ConceptScene } from "./ConceptScene";
import {
  CONCEPT_PAGE_SIZE,
  conceptIdFromHash,
  filterConcepts,
  hashForConcept,
  paperOptions,
} from "./filter";
import { conceptRegistry, type ConceptViz } from "./registry";
import "./concepts.css";

/**
 * /concepts gallery over the concept registry (registry.ts is the seam;
 * the coordinator swaps its source for the 100-concept catalog).
 *
 * Lazy by construction: this route is code-split in router.tsx, the
 * list renders paginated text cards only (no canvas), and exactly one
 * scene mounts — the selected concept. Selection is a #/c/<id> deep
 * link, so a concept URL can be shared and reloaded.
 */
export function ConceptsPage() {
  const [query, setQuery] = useState("");
  const [paperId, setPaperId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(CONCEPT_PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    conceptIdFromHash(window.location.hash),
  );

  useEffect(() => {
    const onHashChange = () => setSelectedId(conceptIdFromHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const papers = useMemo(() => paperOptions(conceptRegistry), []);
  const filtered = useMemo(() => filterConcepts(conceptRegistry, query, paperId), [query, paperId]);
  const selected = conceptRegistry.find((entry) => entry.id === selectedId);

  const openConcept = (entry: ConceptViz) => {
    window.location.hash = hashForConcept(entry.id);
    setSelectedId(entry.id);
    window.scrollTo(0, 0);
  };
  const closeConcept = () => {
    window.history.pushState(null, "", window.location.pathname + window.location.search);
    setSelectedId(null);
  };

  if (selected !== undefined) {
    return <ConceptScene key={selected.id} concept={selected} onBack={closeConcept} />;
  }
  return (
    <ConceptList
      query={query}
      onQueryChange={(next) => {
        setQuery(next);
        setVisibleCount(CONCEPT_PAGE_SIZE);
      }}
      paperId={paperId}
      onPaperChange={(next) => {
        setPaperId(next);
        setVisibleCount(CONCEPT_PAGE_SIZE);
      }}
      papers={papers}
      registryCount={conceptRegistry.length}
      filtered={filtered}
      visible={filtered.slice(0, visibleCount)}
      unknownId={selectedId}
      onOpen={openConcept}
      onShowMore={() => setVisibleCount((count) => count + CONCEPT_PAGE_SIZE)}
    />
  );
}
