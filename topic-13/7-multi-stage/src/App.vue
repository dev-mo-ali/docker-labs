<script setup>
import { ref } from 'vue';

const count = ref(0);
</script>

<template>
  <main>
    <h1>Vue multi-stage build</h1>
    <p>Built by Node.js, served by Nginx.</p>
    <button @click="count++">Clicked {{ count }} times</button>
  </main>
</template>

<style>
main { font-family: sans-serif; text-align: center; margin-top: 15vh; }
h1 { color: #42b883; }
button { font-size: 1rem; padding: 8px 16px; }
</style>
