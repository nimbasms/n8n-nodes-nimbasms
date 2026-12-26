import { pathSegment } from '../nodes/NimbaSMS/pathSegment';

describe('pathSegment', () => {
	it('should keep regular identifiers', () => {
		expect(pathSegment('0b5c2a7e-1f')).toBe('0b5c2a7e-1f');
	});

	it('should not let an identifier reach another endpoint', () => {
		expect(pathSegment('../contacts?a=1')).toBe('..%2Fcontacts%3Fa%3D1');
	});

	it.each(['', ' ', '.', '..'])('should refuse "%s"', (id) => {
		expect(() => pathSegment(id)).toThrow('Invalid identifier');
	});
});
