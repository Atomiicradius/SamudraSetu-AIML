import DataGate from '../story/DataGate.jsx';
import { Limitations, Method, NextSteps } from '../story/Sections.jsx';

export default function MethodPage() {
  return (
    <DataGate>
      {({ results }) => (
        <>
          <Method results={results} />
          <Limitations />
          <NextSteps />
          <p className="st-note st-legacy-note">Looking for the earlier prototype? <a className="st-inline" href="/legacy">Open the original dashboard</a>.</p>
        </>
      )}
    </DataGate>
  );
}
