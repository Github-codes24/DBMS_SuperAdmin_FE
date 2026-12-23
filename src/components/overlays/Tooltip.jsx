import { useState, useRef, useId, } from 'react';
import './overlays.css';
export function Tooltip({ content, children, placement = 'top', delayMs = 200, className = '', }) {
    const [isVisible, setIsVisible] = useState(false);
    const timerRef = useRef(null);
    const id = useId();
    const handleMouseEnter = () => {
        timerRef.current = setTimeout(() => {
            setIsVisible(true);
        }, delayMs);
    };
    const handleMouseLeave = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }
        setIsVisible(false);
    };
    if (!content)
        return <>{children}</>;
    return (<div className={`app-tooltip-wrapper ${className}`} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} onFocus={handleMouseEnter} onBlur={handleMouseLeave} aria-describedby={isVisible ? id : undefined}>
      {children}
      {isVisible && (<div id={id} className={`app-tooltip app-tooltip--${placement}`} role="tooltip">
          {content}
        </div>)}
    </div>);
}
export default Tooltip;
