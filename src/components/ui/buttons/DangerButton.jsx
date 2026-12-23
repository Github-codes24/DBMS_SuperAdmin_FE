import { forwardRef } from 'react';
import { Button } from './Button';
export const DangerButton = forwardRef(function DangerButton({ outline = false, ...props }, ref) {
    return <Button ref={ref} variant={outline ? 'danger-outline' : 'danger'} {...props}/>;
});
export default DangerButton;
