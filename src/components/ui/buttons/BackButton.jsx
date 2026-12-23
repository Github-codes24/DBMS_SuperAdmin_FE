import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { Button } from './Button';
export function BackButton({ label = 'Back', fallbackUrl, variant = 'ghost', size = 'sm', onClick, ...props }) {
    const navigate = useNavigate();
    const handleClick = (event) => {
        if (onClick) {
            onClick(event);
        }
        else {
            if (window.history.length > 1) {
                navigate(-1);
            }
            else if (fallbackUrl) {
                navigate(fallbackUrl);
            }
            else {
                navigate('/dashboard');
            }
        }
    };
    const iconSize = size === 'sm' ? 14 : size === 'lg' ? 18 : 16;
    return (<Button variant={variant} size={size} leftIcon={<ChevronLeft size={iconSize} aria-hidden="true"/>} onClick={handleClick} aria-label={label} {...props}>
      {label}
    </Button>);
}
export default BackButton;
