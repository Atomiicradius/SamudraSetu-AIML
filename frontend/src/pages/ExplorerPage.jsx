import DataGate from '../story/DataGate.jsx';
import Explorer from '../story/Explorer.jsx';

export default function ExplorerPage() {
  return <DataGate>{({ results }) => <Explorer results={results} />}</DataGate>;
}
