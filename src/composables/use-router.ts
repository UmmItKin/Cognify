import { readonly, ref } from "vue"
import { getPageTitle } from "@/config/menu"

const currentPath = ref(window.location.pathname || "/")

export function useRouter() {
  function navigate(path: string) {
    if (path === currentPath.value) return
    window.history.pushState({}, "", path)
    currentPath.value = path
    document.title = getPageTitle(path)
  }

  return {
    currentPath: readonly(currentPath),
    navigate,
  }
}
