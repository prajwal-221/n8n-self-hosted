import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { createHash, type BinaryToTextEncoding } from 'crypto';

export class TextUtils implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Text Utils',
		name: 'textUtils',
		icon: 'file:textUtils.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description: 'Hash, encode/decode, and transform text values',
		defaults: {
			name: 'Text Utils',
		},
		inputs: ['main'],
		outputs: ['main'],
		properties: [
			// ── Operation selector ───────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Encode / Decode',
						value: 'encode',
						description: 'Base64 or URL encode/decode a string',
						action: 'Encode or decode a string',
					},
					{
						name: 'Hash',
						value: 'hash',
						description: 'Generate a cryptographic hash of a string',
						action: 'Hash a string',
					},
					{
						name: 'Transform',
						value: 'transform',
						description: 'Transform text case or format',
						action: 'Transform text',
					},
				],
				default: 'hash',
			},

			// ── Shared input ──────────────────────────────────────────────────
			{
				displayName: 'Text',
				name: 'text',
				type: 'string',
				default: '',
				required: true,
				description: 'The text value to process',
				typeOptions: {
					rows: 3,
				},
			},

			// ── Hash options ──────────────────────────────────────────────────
			{
				displayName: 'Algorithm',
				name: 'hashAlgorithm',
				type: 'options',
				displayOptions: { show: { operation: ['hash'] } },
				options: [
					{ name: 'MD5', value: 'md5' },
					{ name: 'SHA-1', value: 'sha1' },
					{ name: 'SHA-256', value: 'sha256' },
					{ name: 'SHA-512', value: 'sha512' },
				],
				default: 'sha256',
				description: 'Hashing algorithm to use',
			},
			{
				displayName: 'Output Format',
				name: 'hashOutputFormat',
				type: 'options',
				displayOptions: { show: { operation: ['hash'] } },
				options: [
					{ name: 'Hex', value: 'hex' },
					{ name: 'Base64', value: 'base64' },
				],
				default: 'hex',
				description: 'Encoding format for the hash output',
			},

			// ── Encode options ────────────────────────────────────────────────
			{
				displayName: 'Action',
				name: 'encodeAction',
				type: 'options',
				displayOptions: { show: { operation: ['encode'] } },
				options: [
					{ name: 'Base64 Decode', value: 'base64Decode' },
					{ name: 'Base64 Encode', value: 'base64Encode' },
					{ name: 'URL Decode', value: 'urlDecode' },
					{ name: 'URL Encode', value: 'urlEncode' },
				],
				default: 'base64Encode',
			},

			// ── Transform options ─────────────────────────────────────────────
			{
				displayName: 'Action',
				name: 'transformAction',
				type: 'options',
				displayOptions: { show: { operation: ['transform'] } },
				options: [
					{ name: 'Capitalize Words', value: 'capitalize' },
					{ name: 'Lowercase', value: 'lowercase' },
					{ name: 'Remove Whitespace', value: 'removeWhitespace' },
					{ name: 'Reverse', value: 'reverse' },
					{ name: 'Slugify', value: 'slugify' },
					{ name: 'Trim', value: 'trim' },
					{ name: 'Uppercase', value: 'uppercase' },
				],
				default: 'uppercase',
			},

			// ── Output field ──────────────────────────────────────────────────
			{
				displayName: 'Output Field Name',
				name: 'outputField',
				type: 'string',
				default: 'result',
				required: true,
				description:
					'Name of the field to write the result into. The field is added to the existing item JSON.',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const text = this.getNodeParameter('text', i) as string;
				const outputField = this.getNodeParameter('outputField', i) as string;

				let result: string;

				switch (operation) {
					case 'hash': {
						const algorithm = this.getNodeParameter('hashAlgorithm', i) as string;
						const format = this.getNodeParameter('hashOutputFormat', i) as BinaryToTextEncoding;
						result = createHash(algorithm).update(text, 'utf8').digest(format);
						break;
					}

					case 'encode': {
						const action = this.getNodeParameter('encodeAction', i) as string;
						switch (action) {
							case 'base64Encode':
								result = Buffer.from(text, 'utf8').toString('base64');
								break;
							case 'base64Decode':
								result = Buffer.from(text, 'base64').toString('utf8');
								break;
							case 'urlEncode':
								result = encodeURIComponent(text);
								break;
							case 'urlDecode':
								result = decodeURIComponent(text);
								break;
							default:
								throw new NodeOperationError(
									this.getNode(),
									`Unknown encode action: ${action}`,
									{ itemIndex: i },
								);
						}
						break;
					}

					case 'transform': {
						const action = this.getNodeParameter('transformAction', i) as string;
						switch (action) {
							case 'uppercase':
								result = text.toUpperCase();
								break;
							case 'lowercase':
								result = text.toLowerCase();
								break;
							case 'capitalize':
								result = text.replace(/\b\w/g, (c) => c.toUpperCase());
								break;
							case 'reverse':
								result = [...text].reverse().join('');
								break;
							case 'trim':
								result = text.trim();
								break;
							case 'slugify':
								result = text
									.toLowerCase()
									.trim()
									.replace(/[^\w\s-]/g, '')
									.replace(/[\s_]+/g, '-')
									.replace(/^-+|-+$/g, '');
								break;
							case 'removeWhitespace':
								result = text.replace(/\s+/g, '');
								break;
							default:
								throw new NodeOperationError(
									this.getNode(),
									`Unknown transform action: ${action}`,
									{ itemIndex: i },
								);
						}
						break;
					}

					default:
						throw new NodeOperationError(
							this.getNode(),
							`Unknown operation: ${operation}`,
							{ itemIndex: i },
						);
				}

				returnData.push({
					json: {
						...items[i].json,
						[outputField]: result,
					},
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							...items[i].json,
							error: (error as Error).message,
						},
						pairedItem: { item: i },
					});
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
