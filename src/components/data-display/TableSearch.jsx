import { Search, X } from 'lucide-react';
import './dataDisplay.css';
export function TableSearch({ value, onChange, placeholder = 'Search records...', onClear, disabled = false, className = '', autoFocus = false, }) {
    const handleChange = (e) => {
        onChange(e.target.value);
    };
    const handleClear = () => {
        onChange('');
        onClear?.();
    };
    return (<div className={`app-table-search ${className}`}>
      <Search size={15} className="app-table-search__icon" aria-hidden="true"/>
      <input type="text" className="app-table-search__input" value={value} onChange={handleChange} placeholder={placeholder} disabled={disabled} autoFocus={autoFocus} aria-label={placeholder}/>
      {value && (<button type="button" className="app-table-search__clear" onClick={handleClear} aria-label="Clear search" disabled={disabled}>
          <X size={14}/>
        </button>)}
    </div>);
}
