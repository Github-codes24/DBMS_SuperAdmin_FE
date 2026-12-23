import './buttons.css';
export function ActionButtonGroup({ align = 'right', wrap = true, className = '', children, ...props }) {
    const classNames = [
        'app-btn-group',
        `app-btn-group--${align}`,
        !wrap ? 'app-btn-group--nowrap' : '',
        className,
    ]
        .filter(Boolean)
        .join(' ');
    return (<div className={classNames} role="group" {...props}>
      {children}
    </div>);
}
export default ActionButtonGroup;
