export function PageContainer({ children, variant = 'fluid', className = '', }) {
    return (<div className={`app-page-container app-page-container--${variant} ${className}`}>
      {children}
    </div>);
}
export default PageContainer;
