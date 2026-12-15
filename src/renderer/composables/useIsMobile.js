import { ref } from 'vue';
import { BREAKPOINTS } from '../breakpoints.js';

const watchQuery = (media) => {
    const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(media) : null;
    const matches = ref(query?.matches ?? false);

    query?.addEventListener('change', (event) => {
        matches.value = event.matches;
    });

    return matches;
};

const isMobile = watchQuery(BREAKPOINTS.mobile);
const isNarrow = watchQuery(BREAKPOINTS.narrow);
const isShort = watchQuery(BREAKPOINTS.short);

export const useIsMobile = () => ({ isMobile, isNarrow, isShort });
