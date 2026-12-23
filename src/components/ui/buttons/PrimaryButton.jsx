import { forwardRef } from 'react';
import { Button } from './Button';
export const PrimaryButton = forwardRef(function PrimaryButton(props, ref) {
    return <Button ref={ref} variant="primary" {...props}/>;
});
export default PrimaryButton;
