import { computed, reactive, ref, watch } from 'vue';
import { planCurve } from '../../shared/pulls/planner.js';
import { whole } from '../../shared/pulls/format.js';

export function usePlannerRow(options, preferred, initialCopies, startsFresh = () => false) {
    const pickedId = ref(null);
    const pity = ref(0);
    const featured = ref(0);
    const radiance = ref(0);
    const special = ref(true);
    const guaranteed = ref(false);
    const copies = ref(initialCopies);

    const banner = computed(
        () =>
            options.value.find((item) => item.id === pickedId.value) ??
            preferred.value.map(({ id }) => options.value.find((item) => item.id === id)).find(Boolean) ??
            options.value[0] ??
            null,
    );
    const bannerId = computed({
        get: () => banner.value?.id ?? null,
        set: (id) => {
            pickedId.value = id;
        },
    });

    const fresh = computed(() => startsFresh(banner.value));
    const baseline = computed(() =>
        fresh.value
            ? { current: 0, featured: 0, guaranteed: false }
            : {
                  current: banner.value?.current ?? 0,
                  featured: banner.value?.featuredCurrent ?? 0,
                  guaranteed: banner.value?.guaranteed ?? false,
              },
    );

    const rule = computed(() => banner.value?.rule ?? {});
    const featuredHard = computed(() => rule.value.featuredHard ?? null);
    const featuredOnly = computed(() => Boolean(rule.value.offRate));
    const radianceMax = computed(() => (rule.value.radiance ? rule.value.radiance.featured.length - 1 : 0));
    const hasFatePoint = computed(() => Boolean(rule.value.fatePoint));
    const hasGuarantee = computed(() => Boolean(rule.value.rateUp) && rule.value.guarantee !== false);
    const hasSpecial = computed(() => Boolean(rule.value.periodGuarantee));
    const fatePoint = computed({
        get: () => (guaranteed.value ? 1 : 0),
        set: (value) => {
            guaranteed.value = whole(value, 1) === 1;
        },
    });
    const maxCopies = computed(() => banner.value?.maxCopies ?? 5);
    const target = computed(() => (copies.value ? Math.min(copies.value, maxCopies.value) : null));
    const multiOnly = computed(() => Boolean(banner.value?.multiOnly));
    const pullStep = computed(() => (multiOnly.value ? 10 : 1));
    const pityBase = computed(() => (multiOnly.value ? baseline.value.current % 10 : 0));
    const featuredBase = computed(() => (multiOnly.value ? baseline.value.featured % 10 : 0));
    const ticket = computed(() => banner.value?.ticket ?? 'Tickets');
    const history = computed(() => (banner.value?.total ?? 0) > 0);

    const inferredRadiance = computed(() => banner.value?.radiance ?? rule.value.radiance?.start ?? 0);

    const reset = () => {
        pity.value = baseline.value.current;
        featured.value = baseline.value.featured;
        radiance.value = inferredRadiance.value;
        guaranteed.value = baseline.value.guaranteed;
        special.value = true;
    };

    watch(
        [
            () => banner.value?.id,
            fresh,
            () => banner.value?.current,
            () => banner.value?.featuredCurrent,
            () => banner.value?.radiance,
            () => banner.value?.guaranteed,
        ],
        reset,
        { immediate: true },
    );

    const pityValue = computed(() => whole(pity.value, (rule.value.hard ?? 1) - 1));
    const featuredValue = computed(() => (featuredHard.value ? whole(featured.value, featuredHard.value - 1) : 0));
    const radianceValue = computed(() => (radianceMax.value ? whole(radiance.value, radianceMax.value) : null));

    const custom = computed(
        () =>
            Boolean(banner.value) &&
            (pityValue.value !== baseline.value.current ||
                featuredValue.value !== (featuredHard.value ? baseline.value.featured : 0) ||
                (radianceMax.value > 0 && radianceValue.value !== inferredRadiance.value) ||
                (hasGuarantee.value && guaranteed.value !== baseline.value.guaranteed) ||
                (hasSpecial.value && !special.value)),
    );

    const plan = computed(() => ({
        current: pityValue.value,
        featured: featuredValue.value,
        radiance: radianceValue.value,
        special: hasSpecial.value && special.value,
        guaranteed: hasGuarantee.value && guaranteed.value,
        copies: target.value ?? 1,
    }));

    const curve = computed(() => planCurve(rule.value, plan.value));

    return reactive({
        banner,
        bannerId,
        pity,
        featured,
        radiance,
        special,
        guaranteed,
        fatePoint,
        copies,
        featuredHard,
        featuredOnly,
        radianceMax,
        hasFatePoint,
        hasGuarantee,
        hasSpecial,
        maxCopies,
        target,
        multiOnly,
        pullStep,
        pityBase,
        featuredBase,
        ticket,
        history,
        fresh,
        custom,
        curve,
        reset,
    });
}
