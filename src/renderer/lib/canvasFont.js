export const FONT = '"Nunito Variable", "Nunito", sans-serif';

export const font = (weight, size, family = FONT) => `${weight} ${size}px ${family}`;

export const createTextMeasure = (weight, size) => {
    const context = document.createElement('canvas').getContext('2d');

    return (text) => {
        context.font = font(weight, size);

        return context.measureText(text).width;
    };
};
