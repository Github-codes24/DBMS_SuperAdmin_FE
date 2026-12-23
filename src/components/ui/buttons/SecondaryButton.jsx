import { forwardRef } from 'react';
import { Button } from './Button';
export const SecondaryButton = forwardRef(function SecondaryButton(props, ref) {
    return <Button ref={ref} variant="secondary" {...props}/>;
});
export default SecondaryButton;
