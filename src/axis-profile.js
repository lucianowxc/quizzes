const AxisProfile = {
    setMeterAttributes(element, axis, name, position) {
        element.setAttribute('role', 'meter');
        element.setAttribute('aria-label', `${name}: ${axis.negative} a ${axis.positive}`);
        element.setAttribute('aria-valuemin', '-1');
        element.setAttribute('aria-valuemax', '1');
        element.setAttribute('aria-valuenow', String(position));
        element.setAttribute('aria-valuetext', position.toFixed(2));
    },

    createScale(label, axis, value, comparison) {
        const scale = document.createElement('div');
        scale.className = 'axis-profile-scale';

        const fill = document.createElement('span');
        fill.className = 'axis-profile-fill';
        fill.style.left = `${50 + Math.min(value, 0) * 50}%`;
        fill.style.width = `${Math.abs(value) * 50}%`;
        this.setMeterAttributes(fill, axis, label, value);
        scale.appendChild(fill);

        if (comparison) {
            scale.appendChild(this.createMarker(axis, comparison));
        }
        return scale;
    },

    createMarker(axis, comparison) {
        const marker = document.createElement('span');
        marker.className = 'axis-profile-marker';
        marker.style.left = `${(comparison.value + 1) * 50}%`;
        this.setMeterAttributes(marker, axis, comparison.label, comparison.value);
        return marker;
    },

    getDescription(axis, value) {
        if (axis.descriptions === undefined) return null;
        const band = value < -1 / 3 ? 'negative' : value > 1 / 3 ? 'positive' : 'neutral';
        return axis.descriptions[band];
    }
};
