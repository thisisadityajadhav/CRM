<script setup>
import { computed, ref } from 'vue'
import { useExplore } from '../stores/explore.js'
import { fmtNum } from '../lib/metrics.js'
import Workspace from '../components/Workspace.vue'
import LeadTable from '../components/LeadTable.vue'
import EmptyState from '../components/EmptyState.vue'
const x = useExplore()
const TABS = [['Overdue', 'Overdue'], ['Due today', 'Today'], ['Due in 7 days', 'Next 7 days'], ['later', 'Later'], ['Undated follow-up', 'No date']]
const buckets = computed(() => {
  const b = Object.fromEntries(TABS.map(([k]) => [k, []]))
  for (const l of x.visible) { const k = TABS.find(([s]) => l.signals.includes(s))?.[0] ?? (l.nextFollowUp ? 'later' : null); if (k) b[k].push(l) }
  b.Overdue.sort((a, c) => c.daysOverdue - a.daysOverdue)
  for (const k of ['Due in 7 days', 'later']) b[k].sort((a, c) => (a.nextFollowUp < c.nextFollowUp ? -1 : 1))
  return b
})
const tab = ref(TABS.find(([k]) => buckets.value[k].length)?.[0] ?? 'Overdue')
const total = computed(() => Object.values(buckets.value).reduce((n, l) => n + l.length, 0))
const HELP = { Overdue: 'The due date has passed. The longest waiting come first.', 'Due today': 'Follow up with these today.', 'Due in 7 days': 'Coming up this week.', later: 'Scheduled further ahead.', 'Undated follow-up': 'Connected, but the notes hold no outreach date, so a due date cannot be worked out. Log an activity to fix that.' }
</script>
<template>
  <Workspace :assignable="false" title="Follow-ups" :sub="`${fmtNum(total)} leads to follow up with`" :drill="false">
    <el-segmented v-model="tab" :options="TABS.map(([value, label]) => ({ value, label }))" aria-label="When"><template #default="{ item }">{{ item.label }} <span class="num faint">{{ fmtNum(buckets[item.value].length) }}</span></template></el-segmented>
    <p class="muted">{{ HELP[tab] }}</p>
    <LeadTable v-if="buckets[tab].length" :key="tab" :leads="buckets[tab]" local :columns="['company', 'contact1', 'linkedin1', 'nextFollowUp', 'status', 'connection', 'owner', 'lastActivity', 'notes']" />
    <div v-else class="card"><EmptyState icon="CircleCheck" title="All clear" text="Follow-ups appear once a lead has accepted or connected: 2 days after contact, then 7, then 14." /></div>
  </Workspace>
</template>
