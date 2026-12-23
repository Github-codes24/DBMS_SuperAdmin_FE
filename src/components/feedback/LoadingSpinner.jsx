import './feedback.css';
export function LoadingSpinner({ size = 'md', tone = 'primary', label, labelPlacement = 'right', className = '', ariaLabel = 'Loading', }) {
    const isColumn = labelPlacement === 'bottom';
    return (<div className={`app-spinner-wrap ${isColumn ? 'app-spinner-wrap--col' : ''} ${className}`} role="status" aria-label={ariaLabel}>
      <span className={`app-spinner app-spinner--${size} app-spinner--${tone}`} aria-hidden="true"/>
      {label && <span className="app-spinner-label">{label}</span>}
      <span className="visually-hidden">{ariaLabel}</span>
    </div>);
}
