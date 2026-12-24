import { BarChart3, BriefcaseBusiness, ShieldCheck, Users, Store, PhoneCall, LayoutDashboard, Settings } from 'lucide-react';

export const DEFAULT_NAVIGATION_ITEMS = [
  {
    label: 'Dashboard',
    moduleKey: 'dashboard',
    icon: LayoutDashboard,
    href: '/dashboard',
  },
  {
    label: 'User Management',
    moduleKey: 'users',
    icon: Users,
    href: '/users',
  },
  {
    label: 'Vendor Management',
    moduleKey: 'vendors',
    icon: Store,
    href: '/vendors',
  },
  {
    label: 'Telecaller Management',
    moduleKey: 'telecallers',
    icon: PhoneCall,
    href: '/telecallers',
  },
  {
    label: 'Project Management',
    moduleKey: 'projects',
    icon: BriefcaseBusiness,
    href: '/project-management',
    aliases: ['/projects'],
  },
  {
    label: 'Roles & Permissions',
    moduleKey: 'roles',
    icon: ShieldCheck,
    href: '/roles-permissions',
  },
  {
    label: 'Reports & Analytics',
    moduleKey: 'reports',
    icon: BarChart3,
    href: '/reports-analytics',
    aliases: ['/reports'],
  },
  {
    label: 'Settings',
    moduleKey: 'settings',
    icon: Settings,
    href: '/settings',
    aliases: ['/settings/appearance'],
  },
];
