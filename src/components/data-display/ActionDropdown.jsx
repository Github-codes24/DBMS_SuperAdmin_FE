import { MoreVertical } from 'lucide-react';
import { DropdownMenu } from '../overlays';
import './dataDisplay.css';
export function ActionDropdown({ items, trigger, placement = 'bottom-end', className = '', ariaLabel = 'Actions menu', }) {
    const menuItems = items.map((item) => ({
        label: item.label,
        icon: item.icon,
        onClick: item.onClick,
        disabled: item.disabled,
        danger: item.danger,
        divider: item.divider,
    }));
    const defaultTrigger = (<button type="button" className="app-action-trigger-btn" aria-label={ariaLabel} title="More actions">
      <MoreVertical size={16}/>
    </button>);
    return (<DropdownMenu trigger={trigger || defaultTrigger} items={menuItems} placement={placement} className={className}/>);
}
