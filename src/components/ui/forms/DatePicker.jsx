import { forwardRef } from 'react';
import { Calendar } from 'lucide-react';
import { TextInput } from './TextInput';
export const DatePicker = forwardRef(function DatePicker({ value, onChange, min, max, leftIcon = <Calendar size={15} aria-hidden="true"/>, ...props }, ref) {
    return (<TextInput ref={ref} type="date" value={value} min={min} max={max} leftIcon={leftIcon} onChange={(e) => onChange?.(e.target.value)} {...props}/>);
});
export default DatePicker;
