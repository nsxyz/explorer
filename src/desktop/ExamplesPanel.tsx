import studio from './examples/studio.nsxyz?raw';
import deformations from './examples/deformations.nsxyz?raw';
import gravity from './examples/gravity.nsxyz?raw';
import mass from './examples/mass.nsxyz?raw';
import contact from './examples/contact.nsxyz?raw';
import rotation from './examples/rotation.nsxyz?raw';

const experiments = [
  { title: 'Deformations', file: 'deformations.nsxyz', source: deformations, hint: 'Compare bends, twists and waves.' },
  { title: 'Gravity', file: 'gravity.nsxyz', source: gravity, hint: 'Drop two blocks of different masses.' },
  { title: 'Mass', file: 'mass.nsxyz', source: mass, hint: 'Apply equal forces to unequal masses.' },
  { title: 'Contact', file: 'contact.nsxyz', source: contact, hint: 'Drop a block onto a fixed floor.' },
  { title: 'Rotation', file: 'rotation.nsxyz', source: rotation, hint: 'Compare centered and off-center forces.' },
];

export function ExamplesPanel({ busy, onOpen }: { busy: boolean; onOpen: (source: string, file: string) => void }) {
  const entry = ({ title, file, source, hint }: typeof experiments[number]) => (
    <button type="button" key={file} disabled={busy} onClick={() => onOpen(source, file)}>
      <strong>{title}</strong>{hint && <small>{hint}</small>}
    </button>
  );
  return <section className="draft-examples" aria-label="Examples">
    <h3>Examples</h3>
    {entry({ title: 'Sculpture studio', file: 'studio.nsxyz', source: studio, hint: 'Explore the room offline. Click Load page on the wall to read Wikipedia online.' })}
    <h3>Work in progress</h3>
    <p className="draft-warning">Deformations and dynamics are subject to change and unsuitable for production use.</p>
    <p>These examples work offline. Use Play or Step for the four dynamics experiments.</p>
    {experiments.map(entry)}
  </section>;
}
