import { Picker } from "../ui/controls";
import type { PaperOption } from "./filter";
import type { ConceptViz } from "./registry";

export interface ConceptListProps {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly paperId: string | null;
  readonly onPaperChange: (paperId: string | null) => void;
  readonly papers: readonly PaperOption[];
  readonly registryCount: number;
  readonly filtered: readonly ConceptViz[];
  readonly visible: readonly ConceptViz[];
  readonly unknownId: string | null;
  readonly onOpen: (entry: ConceptViz) => void;
  readonly onShowMore: () => void;
}

function ConceptsControls(props: ConceptListProps) {
  return (
    <div className="concepts-controls">
      <input
        type="search"
        className="concepts-search"
        data-testid="concepts-search"
        aria-label="Search concepts"
        placeholder="Search concepts, papers, arXiv ids…"
        value={props.query}
        onChange={(event) => props.onQueryChange(event.target.value)}
      />
      <Picker
        className="concepts-paper-filter"
        testId="concepts-paper-filter"
        ariaLabel="Filter by paper"
        value={props.paperId ?? ""}
        options={[
          { value: "", label: `All papers (${props.registryCount})` },
          ...props.papers.map((paper) => ({
            value: paper.paperId,
            label: `${paper.title} (${paper.count})`,
          })),
        ]}
        onChange={(value) => props.onPaperChange(value === "" ? null : value)}
      />
    </div>
  );
}

function ConceptCard({
  entry,
  onOpen,
}: {
  entry: ConceptViz;
  onOpen: (entry: ConceptViz) => void;
}) {
  return (
    <article data-testid="concept-card" className="card concept-card">
      <h3>{entry.concept}</h3>
      <p className="card-meta">
        {entry.paperTitle} ·{" "}
        <a href={`https://arxiv.org/abs/${entry.arxiv}`}>arXiv:{entry.arxiv}</a>
      </p>
      <p>{entry.explanation}</p>
      <button
        type="button"
        className="concept-open"
        data-testid="concept-open"
        data-concept-id={entry.id}
        onClick={() => onOpen(entry)}
      >
        Open visualization
      </button>
    </article>
  );
}

/** Paginated text-card list: search + paper filter, no canvas mounts. */
export function ConceptList(props: ConceptListProps) {
  const { filtered, visible } = props;
  return (
    <section>
      <h2>Concept visualizations</h2>
      <p>
        One interactive scene per concept from the research papers — search, filter by paper, open a
        concept to play with its sliders.
      </p>
      {props.unknownId !== null && (
        <p className="card-meta" data-testid="concept-unknown">
          Unknown concept: {props.unknownId}
        </p>
      )}
      <ConceptsControls {...props} />
      <p className="concepts-count" data-testid="concepts-count">
        Showing {visible.length} of {filtered.length} concepts
      </p>
      <div className="grid">
        {visible.map((entry) => (
          <ConceptCard key={entry.id} entry={entry} onOpen={props.onOpen} />
        ))}
      </div>
      {filtered.length === 0 && <p data-testid="concepts-empty">No concepts match.</p>}
      {visible.length < filtered.length && (
        <button
          type="button"
          className="concepts-more"
          data-testid="concepts-more"
          onClick={props.onShowMore}
        >
          Show more ({filtered.length - visible.length} remaining)
        </button>
      )}
    </section>
  );
}
