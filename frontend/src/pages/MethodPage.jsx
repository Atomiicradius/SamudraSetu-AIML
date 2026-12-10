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
        </>
      )}
    </DataGate>
  );
}
