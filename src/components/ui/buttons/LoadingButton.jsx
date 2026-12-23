import { forwardRef } from 'react';
import { Button } from './Button';
export const LoadingButton = forwardRef(function LoadingButton({ isLoading, loading, loadingText = 'Processing...', children, ...props }, ref) {
    const activeLoading = isLoading ?? loading ?? false;
    return (<Button ref={ref} isLoading={activeLoading} loadingText={loadingText} {...props}>
        {children}
      </Button>);
});
export default LoadingButton;
