import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import './buttons.css';
export const Button = forwardRef(function Button({ children, className = '', variant = 'primary', size = 'md', isLoading = false, loadingText, leftIcon, rightIcon, icon, fullWidth = false, disabled, type = 'button', ...props }, ref) {
    const isDisabled = disabled || isLoading;
    const effectiveLeftIcon = leftIcon ?? icon;
    const classNames = [
        'app-btn',
        `app-btn--${variant}`,
        `app-btn--${size}`,
        fullWidth ? 'app-btn--full' : '',
        isDisabled ? 'app-btn--disabled' : '',
        className,
    ]
        .filter(Boolean)
        .join(' ');
    const iconSize = size === 'sm' ? 14 : size === 'lg' ? 18 : 16;
    return (<button ref={ref} type={type} className={classNames} disabled={isDisabled} aria-busy={isLoading || undefined} {...props}>
      {isLoading ? (<>
          <Loader2 size={iconSize} className="app-btn-spinner" aria-hidden="true"/>
          <span>{loadingText || children}</span>
        </>) : (<>
          {effectiveLeftIcon && <span className="app-btn-icon-slot">{effectiveLeftIcon}</span>}
          {children && <span>{children}</span>}
          {rightIcon && <span className="app-btn-icon-slot">{rightIcon}</span>}
        </>)}
    </button>);
});
export default Button;
