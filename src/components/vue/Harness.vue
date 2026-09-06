<script setup lang="ts">
import Button from "@/components/ui/Button.vue"
import Input from "@/components/ui/Input.vue"
import Label from "@/components/ui/Label.vue"
import Spinner from "@/components/ui/Spinner.vue"
import Separator from "@/components/ui/Separator.vue"
import { ref } from "vue"
const text = ref("hello")
</script>
<template>
  <div class="flex flex-col gap-4 p-6">
    <div class="flex flex-wrap gap-2">
      <Button>default</Button>
      <Button variant="destructive">destructive</Button>
      <Button variant="outline">outline</Button>
      <Button variant="secondary">secondary</Button>
      <Button variant="ghost">ghost</Button>
      <Button variant="link">link</Button>
      <Button size="sm">sm</Button>
      <Button size="lg">lg</Button>
      <Button disabled>disabled</Button>
    </div>
    <Separator />
    <div class="flex flex-col gap-2">
      <Label for="t">label</Label>
      <Input id="t" v-model="text" />
      <span class="text-sm text-muted-foreground">value: {{ text }}</span>
    </div>
    <Spinner />
  </div>
</template>
