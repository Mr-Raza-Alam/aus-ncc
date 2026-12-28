/**
 * Reusable Wing Filter dropdown (ALL / SD / SW) with crisp, short labels.
 */
export default function WingFilter({
  value = 'ALL',
  onChange = () => {},
  label = 'Wing:',
  id,
  className = '',
}) {
  return (
    <div
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
    >
      {label && (
        <label htmlFor={id} style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155', margin: 0 }}>
          {label}
        </label>
      )}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          padding: '6px 12px',
          fontSize: '0.85rem',
          border: '1px solid #cbd5e1',
          borderRadius: '6px',
          background: '#ffffff',
          color: '#0f172a',
          cursor: 'pointer',
        }}
      >
        <option value="ALL">ALL</option>
        <option value="SD">SD</option>
        <option value="SW">SW</option>
      </select>
    </div>
  );
}
