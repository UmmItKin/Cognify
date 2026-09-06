<script setup lang="ts">
import { ref } from "vue"
import { toast } from "vue-sonner"
import Button from "@/components/ui/Button.vue"
import Spinner from "@/components/ui/Spinner.vue"
import Carousel from "@/components/ui/Carousel.vue"
import CarouselContent from "@/components/ui/CarouselContent.vue"
import CarouselItem from "@/components/ui/CarouselItem.vue"
import CarouselNext from "@/components/ui/CarouselNext.vue"
import CarouselPrevious from "@/components/ui/CarouselPrevious.vue"
import { callLLM } from "@/lib/api/config"
import wordAlternativesPrompt from "@/prompts/word-alternatives.md?raw"

interface Alternative {
  word: string
  definition: string
  example: string
}

/**
 * Two fixes carried over from the React version rather than ported verbatim:
 *
 * 1. It selected a provider by hand and read `grok-api-key` /
 *    `perplexity-api-key` straight out of localStorage, sending the key from
 *    the browser. Text tools are supposed to go through callLLM(), which proxies
 *    via the backend so the key stays server-side.
 * 2. On a failed request it dumped the raw provider JSON into the toast. That
 *    leaks backend detail to the user; the message is generic now and the
 *    detail goes to the console.
 */

const inputWord = ref("")
const alternatives = ref<Alternative[]>([])
const isLoading = ref(false)

async function handleFind() {
  const word = inputWord.value.trim()

  if (!word) {
    toast.warning("Please enter a word")
    return
  }

  if (word.split(/\s+/).length > 5) {
    toast.error("Please provide a single word or short phrase (max 5 words)")
    return
  }

  isLoading.value = true
  alternatives.value = []

  try {
    const response = await callLLM(wordAlternativesPrompt, word, { temperature: 0.5 })

    if (!response.ok) {
      console.error("Word finder request failed", await response.text())
      toast.error("Could not reach the AI service", {
        description: "Please try again in a moment.",
        duration: 8000,
      })
      return
    }

    const data = await response.json()
    let result: string = data.choices?.[0]?.message?.content || ""

    if (!result) {
      toast.error("No response from the AI service")
      return
    }

    if (result.startsWith("ERROR:")) {
      toast.error("Unable to find alternatives", {
        description: result.replace("ERROR: ", ""),
        duration: 8000,
      })
      return
    }

    // Models often wrap JSON in a fenced block despite being told not to.
    result = result.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()

    try {
      alternatives.value = JSON.parse(result) as Alternative[]
      toast.success(`Found ${alternatives.value.length} alternatives!`)
    } catch {
      toast.error("Failed to parse alternatives", {
        description: "The response format was invalid. Please try again.",
        duration: 8000,
      })
    }
  } catch (error) {
    toast.error("Connection Error", {
      description: error instanceof Error ? error.message : "Request failed",
      duration: 10000,
    })
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-4 h-full">
    <div class="space-y-2">
      <h2 class="text-xl font-semibold">Word Alternatives Finder</h2>
      <p class="text-sm text-muted-foreground">
        Enter a difficult English word to find simpler alternatives with the same meaning
      </p>
    </div>

    <div class="flex gap-2">
      <input
        v-model="inputWord"
        type="text"
        placeholder="Enter a word (e.g., Diagnosis, Demonstrate, Utilize...)"
        class="flex-1 h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        :disabled="isLoading"
        @keyup.enter="!isLoading && handleFind()"
      />
      <Button :disabled="isLoading || !inputWord.trim()" @click="handleFind">
        <template v-if="isLoading">
          <Spinner class="mr-2" />
          Finding...
        </template>
        <template v-else>Find Alternatives</template>
      </Button>
    </div>

    <div class="flex-1 min-h-0 relative">
      <div
        v-if="isLoading"
        class="absolute inset-0 flex items-center justify-center bg-muted/80 rounded-lg z-10"
      >
        <Spinner class="size-16 text-primary" />
      </div>

      <div v-else-if="alternatives.length > 0" class="h-full flex items-center justify-center px-16">
        <Carousel class="w-full max-w-2xl">
          <CarouselContent>
            <CarouselItem v-for="(alt, index) in alternatives" :key="index">
              <div class="p-1">
                <div class="rounded-lg border-2 border-primary bg-card p-8 shadow-lg">
                  <div class="space-y-4">
                    <div class="text-center">
                      <!-- Model output: keep the authored capitalisation. -->
                      <h3 class="preserve-case text-4xl font-bold text-primary mb-2">
                        {{ alt.word }}
                      </h3>
                      <div class="text-sm text-muted-foreground">
                        Alternative {{ index + 1 }} of {{ alternatives.length }}
                      </div>
                    </div>

                    <div class="space-y-3 pt-4 border-t">
                      <div>
                        <h4
                          class="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-1"
                        >
                          Definition
                        </h4>
                        <p class="preserve-case text-base leading-relaxed">{{ alt.definition }}</p>
                      </div>

                      <div>
                        <h4
                          class="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-1"
                        >
                          Example
                        </h4>
                        <p class="preserve-case text-base leading-relaxed italic">
                          "{{ alt.example }}"
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CarouselItem>
          </CarouselContent>
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
      </div>

      <div
        v-else
        class="h-full flex items-center justify-center rounded-lg border border-input bg-muted"
      >
        <div class="text-center text-muted-foreground">
          <p class="text-lg mb-2">Send me a word :)</p>
          <p class="text-sm">Enter a word above to find alternatives</p>
          <p class="text-xs mt-1">
            Works best with single words or short phrases (max 5 words)
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
