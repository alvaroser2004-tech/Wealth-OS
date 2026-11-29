import { forwardRef, type AnchorHTMLAttributes } from "react";
import { PATH_TO_HASH } from "./routes";

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { readonly href: string };

/** Stand-in for next/link: navigates by hash and starts the new section at the top. */
const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ href, onClick, ...props }, ref) {
  return (
    <a
      ref={ref}
      href={`#${PATH_TO_HASH[href] ?? "resumen"}`}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) window.scrollTo({ top: 0 });
      }}
      {...props}
    />
  );
});

export default Link;
