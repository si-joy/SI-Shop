import { Link } from "react-router-dom";

export default function ButtonLink({ to, variant = "primary", className = "", ...props }) {
  const classes = `si-hero-${variant} ${className}`.trim();
  return to
    ? <Link to={to} className={classes} {...props} />
    : <a className={classes} {...props} />;
}
