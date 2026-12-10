import { Shell } from './Shell.jsx';
import { SECTIONS } from './sections.js';
import '../styles/story.css';

// Placeholder body: later tasks replace each section with its real content.
export default function StoryPage() {
  return (
    <Shell>
      {SECTIONS.map((s) => (
        <section key={s.id} id={s.id} className="st-section" aria-labelledby={`${s.id}-h`}>
          <h2 id={`${s.id}-h`}>{s.title}</h2>
        </section>
      ))}
    </Shell>
  );
}
