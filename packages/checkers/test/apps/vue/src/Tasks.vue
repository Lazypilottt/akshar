<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ tasks: { name: string; owner: string; isDone: boolean }[] }>();
const { t } = useI18n();
const left = computed(() => props.tasks.filter((task) => !task.isDone).length);
const heading = computed(() => t('tasks.title'));
</script>

<template>
  <section :class="'tasks ' + (left ? 'open' : 'done')">
    <h1>{{ heading }}</h1>
    <p>{{ t('tasks.left', left) }}</p>
    <ul>
      <li v-for="task in tasks" :key="task.name">
        <task-icon /> {{ task.name }}
        <span>{{ $t('tasks.owner') }}: {{ task.owner }}</span>
        <button :title="$t('tasks.done')" @click="$emit('done', task.name)">
          {{ $t('tasks.done') }}
        </button>
      </li>
    </ul>
    <i18n-t keypath="tasks.terms" tag="p">
      <template #link>
        <a href="/rules">{{ $t('link') }}</a>
      </template>
    </i18n-t>
  </section>
</template>
