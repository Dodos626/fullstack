// Mounts a sheet form only while open, so each opening starts from fresh initial state.
export const whenOpen = (Component) => {
    const Wrapped = (props) => (props.open ? <Component {...props} /> : null);
    Wrapped.displayName = `WhenOpen(${Component.name || 'Form'})`;
    return Wrapped;
};
