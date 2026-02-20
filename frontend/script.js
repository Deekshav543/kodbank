/* script.js — Shared KodBank Utilities */
/* This file is available for shared page logic if needed.
   Core page-specific logic is embedded in each HTML file.
   Add global helpers or shared utilities here. */

// Example: Global API error handler
window.handleApiError = function (status) {
    if (status === 401) {
        window.location.href = '/login';
    }
};
