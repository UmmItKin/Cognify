# Plan to Fix Sonner Toast Styles

## Problem Analysis
The user reported that `sonner` toasts are missing styles or appearing incorrectly. This is caused by the missing import of `sonner/dist/styles.css`.
The project uses `sonner` in multiple components, and the `Toaster` component is rendered in `src/components/layout/Shell.tsx`, which is used in `src/layouts/AppLayout.astro`.

## Proposed Changes

1.  **Add CSS Import**:
    - Modify `src/layouts/AppLayout.astro` to import the required CSS file.
    - This ensures the styles are available globally for the Astro application.

    ```typescript
    // src/layouts/AppLayout.astro
    import '@/styles/global.css';
    import 'sonner/dist/styles.css'; // Add this line
    ```

2.  **Rebuild Application**:
    - The user requested to use `./rebuild.sh`.
    - However, only `./restart.sh` exists in the project root.
    - `./restart.sh` supports a `--rebuild` flag.
    - I will assume the user meant `./restart.sh` and run:
      `./restart.sh --rebuild frontend`

## Verification
- After rebuilding, the frontend should have the correct styles for toasts.
- The `Toaster` component in `Shell.tsx` will now render toasts with the correct visual appearance.
