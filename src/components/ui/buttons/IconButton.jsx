import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import './buttons.css';
export const IconButton = forwardRef(function IconButton({ icon, 'aria-label': ariaLabel, variant = 'secondary', size = 'md', rounded = false, tooltip, isLoading = false, disabled, className = '', type = 'button', ...props }, ref) {
    const isDisabled = disabled || isLoading;
    const iconSize = size === 'sm' ? 14 : size === 'lg' ? 20 : 16;
    const classNames = [
        'app-btn',
        'app-btn-icon',
        `app-btn--${variant}`,
        `app-btn-icon--${size}`,
        rounded ? 'app-btn-icon--rounded' : '',
        isDisabled ? 'app-btn--disabled' : '',
        className,
    ]
        .filter(Boolean)
        .join(' ');
    return (<button ref={ref} type={type} className={classNames} aria-label={ariaLabel} title={tooltip || ariaLabel} disabled={isDisabled} aria-busy={isLoading || undefined} {...props}>
        {isLoading ? (<Loader2 size={iconSize} className="app-btn-spinner" aria-hidden="true"/>) : (icon)}
      </button>);
});
export default IconButton;
