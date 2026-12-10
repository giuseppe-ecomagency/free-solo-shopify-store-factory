/** Runs before paint inside admin pages: applies the saved theme (light / dark / system) without a flash. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("fs-theme")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;
