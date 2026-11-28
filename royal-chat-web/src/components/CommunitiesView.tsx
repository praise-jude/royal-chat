import { Plus } from "lucide-react";
import { communities } from "@/lib/data";

export default function CommunitiesView() {
  return (
    <section className="page" aria-labelledby="comm-title">
      <div className="pane-head">
        <h2 id="comm-title">Communities</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="New community (coming soon)" disabled>
          <Plus size={20} strokeWidth={1.8} />
        </button>
      </div>
      <div className="cards">
        {communities.map((c) => (
          <article key={c.id} className="card">
            <div className="kicker">{c.kicker}</div>
            <h3>{c.title}</h3>
            <div className="text-muted">{c.meta}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
